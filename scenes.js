/* ==========================================================================
   Imprimer des possibles · scènes animées
   Chaque scène s’accroche à un élément [data-scene]. deck.js appelle enter(),
   leave() et resize() : rien ne tourne hors de la diapositive active, et tout
   repart de zéro à chaque visite.
   ========================================================================== */
(function () {
  'use strict';

  const C = {
    ink: '#0D1617', ink2: '#142322', ink3: '#1B2E2D', paper: '#F2EFE6', paper2: '#E9E4D6',
    teal: '#127676', tealDeep: '#0B4E4E', tealGlow: '#1FA3A0', tealMid: '#1D8F8C',
    orange: '#E4632E', orangeDeep: '#B8431A', jaune: '#E3A535', hot: '#FFF1C7', fog: '#9DB1AF',
    slate: '#5D6B6A',
  };
  const MONO = "500 15px ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace";
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const factories = Object.create(null);
  const mounted = new Map();
  let deckScale = 1;

  /* ---- Registre ---- */
  function define(name, factory) { factories[name] = factory; }

  function mountAll(slides) {
    slides.forEach((slide) => {
      const list = [];
      slide.querySelectorAll('[data-scene]').forEach((el) => {
        const factory = factories[el.dataset.scene];
        if (!factory) return;
        try { list.push(factory(el, slide) || {}); }
        catch (err) { console.error('[scène ' + el.dataset.scene + ']', err); }
      });
      mounted.set(slide, list);
    });
  }

  function call(slide, method, arg) {
    (mounted.get(slide) || []).forEach((scene) => {
      if (typeof scene[method] !== 'function') return;
      try { scene[method](arg); } catch (err) { console.error('[scène] ' + method, err); }
    });
  }

  function resize(scale) {
    deckScale = scale || 1;
    mounted.forEach((list) => list.forEach((scene) => {
      if (typeof scene.resize !== 'function') return;
      try { scene.resize(); } catch (err) { console.error('[scène] resize', err); }
    }));
  }

  /* ---- Outils ---- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { const k = clamp(t, 0, 1); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function smooth(a, b, v) { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
  function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    const A = rgb(a), B = rgb(b), k = clamp(t, 0, 1);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * k) + ',' + Math.round(A[1] + (B[1] - A[1]) * k) + ',' + Math.round(A[2] + (B[2] - A[2]) * k) + ')';
  }
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function fitCanvas(canvas, w, h) {
    const ratio = clamp(deckScale * (window.devicePixelRatio || 1), 0.5, 3);
    const bw = Math.max(1, Math.round(w * ratio));
    const bh = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { ctx, ratio };
  }
  function animator(step) {
    let raf = 0, t0 = 0, running = false;
    function tick(ts) {
      if (!running) return;
      if (!t0) t0 = ts;
      if (step(ts - t0) === false) { running = false; return; }
      raf = requestAnimationFrame(tick);
    }
    return {
      start() { cancelAnimationFrame(raf); running = true; t0 = 0; raf = requestAnimationFrame(tick); },
      stop() { running = false; cancelAnimationFrame(raf); },
      get running() { return running; },
    };
  }
  let fontsReady = null;
  function whenFonts() {
    if (!fontsReady) {
      const load = document.fonts && document.fonts.load
        ? Promise.all([document.fonts.load('400 100px Anton'), document.fonts.load('600 20px Oswald')])
        : Promise.resolve();
      fontsReady = Promise.race([load, new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
    }
    return fontsReady;
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function spacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }
  /* La tête d’impression : bloc chauffant, filet orange, buse, halo de chaleur. */
  function drawHotend(ctx, x, y, heat) {
    if (heat > 0) {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, 30);
      gr.addColorStop(0, 'rgba(255,241,199,' + (0.9 * heat).toFixed(3) + ')');
      gr.addColorStop(0.4, 'rgba(227,165,53,' + (0.45 * heat).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(228,99,46,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#26332F'; ctx.strokeStyle = C.fog; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.rect(x - 16, y - 44, 32, 22); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.orange; ctx.fillRect(x - 16, y - 25, 32, 3);
    ctx.fillStyle = C.fog;
    ctx.beginPath(); ctx.moveTo(x - 9, y - 22); ctx.lineTo(x + 9, y - 22); ctx.lineTo(x + 2.5, y - 3); ctx.lineTo(x - 2.5, y - 3); ctx.closePath(); ctx.fill();
  }

  /* ---- Impression de texte, couche par couche ---- */
  define('textprint', (canvas, slide) => {
    const W = Number(canvas.getAttribute('width'));
    const H = Number(canvas.getAttribute('height'));
    const LAYER = 5, PREHEAT = 750, PARK = 520, COOL = 650;
    const FAMILY = "Anton, Oswald, Impact, 'Arial Narrow', sans-serif";
    const statusEl = canvas.dataset.status ? document.getElementById(canvas.dataset.status) : null;
    const doneClass = canvas.dataset.doneClass || '';
    let lines = (canvas.dataset.lines || '').split('|').filter(Boolean);
    let model = null, ctx = null, ratio = 1, sctx = null;
    const solid = document.createElement('canvas');
    let solidUpTo = 0, duration = 3200, active = false, state = 'idle', delayTimer = 0, lastStatus = '';

    function setStatus(text) {
      if (statusEl && text !== lastStatus) { statusEl.textContent = text; lastStatus = text; }
    }

    function layout() {
      const m = document.createElement('canvas');
      m.width = W; m.height = H;
      const g = m.getContext('2d', { willReadFrequently: true });
      let size = Number(canvas.dataset.size || 200);
      g.font = '400 ' + size + 'px ' + FAMILY;
      const widest = Math.max(1, ...lines.map((l) => g.measureText(l).width));
      if (widest > W * 0.95) size = size * (W * 0.95) / widest;
      let mets, gap, totalH;
      const measure = () => {
        g.font = '400 ' + size + 'px ' + FAMILY;
        mets = lines.map((l) => {
          const mt = g.measureText(l);
          return { asc: mt.actualBoundingBoxAscent || size * 0.74, desc: mt.actualBoundingBoxDescent || 0 };
        });
        gap = size * 0.12;
        totalH = mets.reduce((a, b) => a + b.asc + b.desc, 0) + gap * (lines.length - 1);
      };
      measure();
      if (totalH > H * 0.94) { size *= (H * 0.94) / totalH; measure(); }
      g.clearRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      let y = (H - totalH) / 2;
      mets.forEach((mt, i) => { g.fillText(lines[i], W / 2, y + mt.asc); y += mt.asc + mt.desc + gap; });
      const data = g.getImageData(0, 0, W, H).data;
      const layers = [];
      for (let top = Math.floor((H - LAYER) / LAYER) * LAYER; top >= 0; top -= LAYER) {
        const row = Math.min(H - 1, top + Math.floor(LAYER / 2));
        const base = row * W * 4 + 3;
        const spans = [];
        let x = 0;
        while (x < W) {
          while (x < W && data[base + x * 4] < 110) x++;
          if (x >= W) break;
          const x0 = x;
          while (x < W && data[base + x * 4] >= 110) x++;
          if (x - x0 >= 2) spans.push([x0, x]);
        }
        if (spans.length) layers.push({ top, spans });
      }
      let length = 0;
      layers.forEach((L, i) => {
        const dir = i % 2 ? -1 : 1;
        const order = dir > 0 ? L.spans : L.spans.slice().reverse();
        L.segs = []; L.start = length;
        let prev = null;
        order.forEach(([a, b]) => {
          const from = dir > 0 ? a : b, to = dir > 0 ? b : a;
          if (prev !== null) {
            const len = Math.abs(from - prev) * 0.2;
            L.segs.push({ print: false, from: prev, to: from, len });
            length += len;
          }
          const len = Math.abs(to - from);
          L.segs.push({ print: true, from, to, len });
          length += len;
          prev = to;
        });
        L.end = length;
      });
      duration = clamp(layers.length * 38, 1800, 3800);
      model = { layers, length: Math.max(1, length) };
    }

    function prepare() {
      ({ ctx, ratio } = fitCanvas(canvas, W, H));
      solid.width = Math.max(1, Math.round(W * ratio));
      solid.height = Math.max(1, Math.round(H * ratio));
      sctx = solid.getContext('2d');
      sctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      solidUpTo = 0;
    }
    function faceColor(i) { return i % 2 ? C.paper2 : C.paper; }
    function hotColor(age) {
      const t = clamp(age / COOL, 0, 1);
      if (t < 0.22) return mix(C.hot, C.jaune, t / 0.22);
      if (t < 0.6) return mix(C.jaune, C.orange, (t - 0.22) / 0.38);
      return mix(C.orange, C.paper, (t - 0.6) / 0.4);
    }
    function paintLayer(g, L, color) {
      g.fillStyle = color;
      for (const [a, b] of L.spans) g.fillRect(a, L.top, b - a, LAYER - 1);
    }
    function layerDone(i) { return PREHEAT + (model.layers[i].end / model.length) * duration; }
    function drawSolid() {
      ctx.save();
      ctx.shadowColor = 'rgba(18,118,118,.9)';
      ctx.shadowOffsetX = 5 * ratio; ctx.shadowOffsetY = 5 * ratio; ctx.shadowBlur = 0;
      ctx.drawImage(solid, 0, 0, W, H);
      ctx.restore();
    }
    function drawGhost(from) {
      ctx.fillStyle = 'rgba(242,239,230,.15)';
      const L = model.layers;
      for (let i = from; i < L.length; i++) for (const [a, b] of L[i].spans) ctx.fillRect(a, L[i].top + LAYER - 2, b - a, 1);
    }
    function renderFinal() {
      if (!model) return;
      for (; solidUpTo < model.layers.length; solidUpTo++) paintLayer(sctx, model.layers[solidUpTo], faceColor(solidUpTo));
      ctx.clearRect(0, 0, W, H);
      drawSolid();
    }
    function renderWaiting() { ctx.clearRect(0, 0, W, H); drawGhost(0); }
    function fillSeg(a, b, top) { const w = Math.abs(b - a); if (w > 0) ctx.fillRect(Math.min(a, b), top, w, LAYER - 1); }

    function frame(t) {
      const layers = model.layers, length = model.length;
      ctx.clearRect(0, 0, W, H);
      const pt = t - PREHEAT;
      const pos = clamp(pt / duration, 0, 1) * length;
      let cur = 0;
      if (pt >= duration) cur = layers.length;
      else if (pt >= 0) { cur = layers.findIndex((L) => pos < L.end); if (cur < 0) cur = layers.length; }
      while (solidUpTo < cur && t - layerDone(solidUpTo) > COOL) { paintLayer(sctx, layers[solidUpTo], faceColor(solidUpTo)); solidUpTo++; }
      drawGhost(cur);
      drawSolid();
      for (let i = solidUpTo; i < cur; i++) paintLayer(ctx, layers[i], hotColor(t - layerDone(i)));
      let nx = W / 2, ny = layers.length ? layers[0].top : H, heat = 0;
      if (pt < 0) {
        const L0 = layers[0];
        if (L0) { nx = L0.segs[0].from; ny = L0.top; }
        heat = clamp(t / PREHEAT, 0, 1);
        setStatus('Préchauffage · ' + Math.round(25 + 195 * heat) + ' °C');
      } else if (cur < layers.length) {
        const L = layers[cur];
        let acc = L.start;
        nx = L.segs.length ? L.segs[0].from : nx; ny = L.top;
        ctx.save();
        ctx.shadowColor = 'rgba(227,165,53,.9)'; ctx.shadowBlur = 14 * ratio; ctx.fillStyle = C.hot;
        for (const sg of L.segs) {
          if (pos >= acc + sg.len) { if (sg.print) fillSeg(sg.from, sg.to, L.top); acc += sg.len; nx = sg.to; continue; }
          const k = sg.len ? (pos - acc) / sg.len : 1;
          const x = sg.from + (sg.to - sg.from) * k;
          if (sg.print) fillSeg(sg.from, x, L.top);
          nx = x;
          break;
        }
        ctx.restore();
        heat = 1;
        setStatus('Impression · couche ' + (cur + 1) + ' / ' + layers.length);
      } else {
        const pk = ease((pt - duration) / PARK);
        const Lt = layers[layers.length - 1];
        const sx = Lt ? Lt.segs[Lt.segs.length - 1].to : W / 2;
        nx = sx + (W + 60 - sx) * pk;
        ny = (Lt ? Lt.top : 0) - 70 * pk;
        heat = 1 - pk;
      }
      if (nx < W + 40) drawHotend(ctx, nx, ny, heat);
    }

    function finish() {
      state = 'done';
      const n = model ? model.layers.length : 0;
      setStatus('Terminé · ' + n + ' couches · ' + (n * 0.2).toFixed(1).replace('.', ',') + ' mm');
      if (doneClass) slide.classList.add(doneClass);
    }
    const anim = animator((t) => {
      if (!model) return false;
      frame(t);
      if (t > PREHEAT + duration + Math.max(PARK, COOL) + 60) { renderFinal(); finish(); return false; }
      return true;
    });
    function play(delay) {
      clearTimeout(delayTimer);
      anim.stop();
      state = 'waiting';
      if (doneClass) slide.classList.remove(doneClass);
      whenFonts().then(() => {
        if (!active) return;
        layout();
        prepare();
        if (reduceMotion.matches) { renderFinal(); finish(); return; }
        renderWaiting();
        setStatus('Préchauffage de la buse');
        delayTimer = setTimeout(() => { if (active) { state = 'running'; anim.start(); } }, delay || 0);
      });
    }
    canvas.printText = (text) => {
      lines = [String(text).toUpperCase()];
      if (active) play(0);
    };
    return {
      enter(opts) { active = true; play(opts && opts.delay ? opts.delay : 0); },
      leave() { active = false; clearTimeout(delayTimer); anim.stop(); if (state === 'running') state = 'done'; },
      resize() {
        if (!model) return;
        prepare();
        if (state === 'running') return;
        if (state === 'waiting') renderWaiting(); else renderFinal();
      },
    };
  });

  /* ---- Formulaire de la dernière diapositive ---- */
  define('printform', (form) => {
    const target = document.getElementById(form.dataset.target);
    const input = form.querySelector('input');
    const live = document.getElementById('imprime-live');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = (input.value || '').trim().slice(0, 22) || 'Merci';
      if (target && typeof target.printText === 'function') target.printText(value);
      if (live) live.textContent = 'La machine imprime « ' + value + ' ».';
    });
    return {};
  });

  /* ---- Engrenages du cycle du faire ---- */
  define('gears', (canvas) => {
    const W = Number(canvas.getAttribute('width'));
    const H = Number(canvas.getAttribute('height'));
    const M = 11, SQ = 0.55, LH = 5, NL = 11, PRINT_MS = 2300;
    const defs = [
      { label: 'OBSERVER', z: 22 }, { label: 'CONCEVOIR', z: 18 }, { label: 'IMPRIMER', z: 14, hot: true },
      { label: 'TESTER', z: 18 }, { label: 'CORRIGER', z: 22 },
    ];
    const tilt = [-35, 35, -35, 35].map((d) => d * Math.PI / 180);
    const gears = defs.map((d) => Object.assign({}, d, { r: M * d.z / 2 }));
    gears[0].x = 0; gears[0].y = 0;
    for (let i = 1; i < gears.length; i++) {
      const d = gears[i - 1].r + gears[i].r;
      gears[i].x = gears[i - 1].x + d * Math.cos(tilt[i - 1]);
      gears[i].y = gears[i - 1].y + d * Math.sin(tilt[i - 1]);
    }
    const minX = Math.min(...gears.map((g) => g.x - g.r - M));
    const maxX = Math.max(...gears.map((g) => g.x + g.r + M));
    const minY = Math.min(...gears.map((g) => g.y - g.r - M));
    const maxY = Math.max(...gears.map((g) => g.y + g.r + M));
    const offX = (W - (maxX - minX)) / 2 - minX;
    const offY = (H - (maxY - minY) * SQ) / 2 - minY * SQ + NL * LH * 0.5;
    gears.forEach((g) => {
      const p = (Math.PI * 2) / g.z, rr = g.r - 1.25 * M, rt = g.r + M;
      g.profile = [];
      for (let k = 0; k < g.z; k++) {
        const a = k * p;
        g.profile.push([rr, a - 0.5 * p], [rr, a - 0.27 * p], [rt, a - 0.12 * p], [rt, a + 0.12 * p], [rr, a + 0.27 * p]);
      }
      g.side = g.hot ? [C.orangeDeep, '#CC5426'] : ['#0E5F5F', C.teal];
      g.top = g.hot ? C.orange : C.tealMid;
      g.ink = g.hot ? C.ink : C.paper;
    });
    const order = gears.map((_, i) => i).sort((a, b) => gears[a].y - gears[b].y);
    function phases(phi0) {
      const ph = [phi0];
      for (let i = 1; i < gears.length; i++) {
        const a = gears[i - 1], b = gears[i];
        const th = Math.atan2(b.y - a.y, b.x - a.x);
        ph[i] = -(a.z / b.z) * (ph[i - 1] - th) + th + Math.PI - Math.PI / b.z;
      }
      return ph;
    }
    let ctx, ratio;
    function fit() { ({ ctx, ratio } = fitCanvas(canvas, W, H)); }
    fit();
    function outline(g, phi, z) {
      ctx.beginPath();
      const pr = g.profile;
      for (let j = 0; j < pr.length; j++) {
        const a = pr[j][1] + phi, r = pr[j][0];
        const x = offX + g.x + r * Math.cos(a);
        const y = offY + (g.y + r * Math.sin(a)) * SQ - z;
        if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      const pp = clamp(t / PRINT_MS, 0, 1);
      const shown = pp * NL;
      const spin = Math.max(0, t - PRINT_MS - 250);
      const ph = phases(spin * 0.00032);
      for (const g of gears) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath();
        ctx.ellipse(offX + g.x + 4, offY + g.y * SQ + 8, g.r + M, (g.r + M) * SQ, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const i of order) {
        const g = gears[i];
        const n = Math.min(NL, Math.ceil(shown));
        for (let k = 0; k < n; k++) {
          outline(g, ph[i], k * LH);
          let fill = g.side[k % 2];
          if (pp >= 1 && k === NL - 1) fill = g.top;
          if (pp < 1 && k >= Math.floor(shown) - 1) fill = mix(C.hot, g.side[k % 2], clamp(shown - (k + 1), 0, 1));
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = 'rgba(13,22,23,.38)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (pp >= 1) {
          const cx = offX + g.x, cy = offY + g.y * SQ - (NL - 1) * LH;
          ctx.fillStyle = g.ink;
          ctx.font = '600 ' + (g.z <= 14 ? 19 : 21) + "px Oswald, 'Arial Narrow', sans-serif";
          spacing(ctx, 1.5);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(g.label, cx, cy + 1);
        }
      }
      if (pp < 1) {
        ctx.font = MONO; spacing(ctx, 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = C.fog;
        ctx.fillText('IMPRESSION · COUCHE ' + Math.min(NL, Math.ceil(shown)) + ' / ' + NL, 8, 22);
      }
    }
    const anim = animator((t) => { draw(t); return true; });
    let active = false;
    return {
      enter() {
        active = true;
        fit();
        whenFonts().then(() => {
          if (!active) return;
          if (reduceMotion.matches) { draw(PRINT_MS + 250); return; }
          anim.start();
        });
      },
      leave() { active = false; anim.stop(); },
      resize() { fit(); if (!anim.running) draw(PRINT_MS + 250); },
    };
  });

  /* ---- Schéma de l’imprimante ---- */
  define('fdm', (svg) => {
    const NSURI = 'http://www.w3.org/2000/svg';
    const head = document.getElementById('fdm-head');
    const bedG = document.getElementById('fdm-bed');
    const layersG = document.getElementById('fdm-layers');
    const filament = document.getElementById('fdm-filament');
    const spool = document.getElementById('fdm-spool');
    const gearA = document.getElementById('fdm-gear-a');
    const gearB = document.getElementById('fdm-gear-b');
    const heat = svg.querySelector('.fdm-heat');
    const X0 = 440, X1 = 680, LH = 12, NL = 12, PASS = 640, DROP = 170, HOLD = 1300, RESET = 800;
    const STEP = PASS + DROP, PRINT = NL * STEP, CYCLE = PRINT + HOLD + RESET;
    const rects = [];
    for (let k = 0; k < NL; k++) {
      const r = document.createElementNS(NSURI, 'rect');
      r.setAttribute('y', String(364 - (k + 1) * LH + 1));
      r.setAttribute('height', String(LH - 1));
      r.setAttribute('rx', '2');
      r.setAttribute('x', String(X0));
      r.setAttribute('width', '0');
      r.setAttribute('fill', C.tealGlow);
      layersG.appendChild(r);
      rects.push(r);
    }
    let spoolA = 0, gearRot = 0, lastT = 0;
    const endX = NL % 2 ? X0 : X1;
    function place(t) {
      const tc = t % CYCLE;
      let hx = X0, bedOff = 0, opacity = 1, extruding = false;
      if (tc < PRINT) {
        const k = Math.floor(tc / STEP), u = tc - k * STEP, dir = k % 2 ? -1 : 1;
        for (let j = 0; j < NL; j++) {
          if (j < k) { rects[j].setAttribute('x', String(X0)); rects[j].setAttribute('width', String(X1 - X0)); }
          else if (j > k) rects[j].setAttribute('width', '0');
        }
        if (u < PASS) {
          const p = u / PASS;
          extruding = true;
          hx = dir > 0 ? X0 + (X1 - X0) * p : X1 - (X1 - X0) * p;
          const w = (X1 - X0) * p;
          rects[k].setAttribute('x', String(dir > 0 ? X0 : X1 - w));
          rects[k].setAttribute('width', w.toFixed(1));
          bedOff = k * LH;
        } else {
          hx = dir > 0 ? X1 : X0;
          rects[k].setAttribute('x', String(X0));
          rects[k].setAttribute('width', String(X1 - X0));
          bedOff = (k + (u - PASS) / DROP) * LH;
        }
        for (let j = 0; j <= k; j++) {
          const age = tc - (j * STEP + PASS);
          rects[j].setAttribute('fill', age < 0 ? C.hot : mix(C.jaune, j % 2 ? '#178A87' : C.tealGlow, clamp(age / 900, 0, 1)));
        }
      } else if (tc < PRINT + HOLD) {
        hx = endX;
        bedOff = NL * LH;
        rects.forEach((r, j) => { r.setAttribute('x', String(X0)); r.setAttribute('width', String(X1 - X0)); r.setAttribute('fill', j % 2 ? '#178A87' : C.tealGlow); });
      } else {
        const u = ease((tc - PRINT - HOLD) / RESET);
        hx = endX + (X0 - endX) * u;
        bedOff = NL * LH * (1 - u);
        opacity = 1 - u;
      }
      layersG.setAttribute('opacity', opacity.toFixed(3));
      head.setAttribute('transform', 'translate(' + hx.toFixed(1) + ' 0)');
      bedG.setAttribute('transform', 'translate(0 ' + bedOff.toFixed(1) + ')');
      filament.setAttribute('d', 'M188 158 C 300 205, ' + (hx - 150).toFixed(1) + ' 118, ' + hx.toFixed(1) + ' 244');
      const dt = Math.max(0, t - lastT);
      lastT = t;
      if (extruding) { spoolA -= dt * 0.012; gearRot += dt * 0.5; }
      spool.setAttribute('transform', 'rotate(' + spoolA.toFixed(2) + ' 120 130)');
      gearA.setAttribute('transform', 'rotate(' + gearRot.toFixed(1) + ' -15 273)');
      gearB.setAttribute('transform', 'rotate(' + (-gearRot).toFixed(1) + ' 15 273)');
      if (heat) heat.setAttribute('opacity', (0.75 + 0.25 * Math.sin(t / 160)).toFixed(3));
    }
    const anim = animator((t) => { place(t); return true; });
    place(STEP * 6 + PASS * 0.5);
    return {
      enter() { lastT = 0; if (reduceMotion.matches) { place(STEP * 6 + PASS * 0.5); return; } anim.start(); },
      leave() { anim.stop(); },
    };
  });

  /* ---- Le raté, puis le deuxième essai ---- */
  define('spaghetti', (canvas) => {
    const W = Number(canvas.getAttribute('width'));
    const H = Number(canvas.getAttribute('height'));
    const cx = W / 2, base = H - 96, R0 = 122, HV = 318, TURNS = 23, N = 1400;
    const FAIL = 0.3, iFail = Math.floor(FAIL * N);
    const helix = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, a = s * TURNS * Math.PI * 2 - Math.PI / 2;
      const R = R0 * (0.82 + 0.28 * Math.sin(Math.PI * (0.1 + 0.9 * s)));
      helix.push({ x: cx + R * Math.cos(a), y: base - s * HV + R * 0.22 * Math.sin(a), front: Math.sin(a) >= 0 });
    }
    const rand = rng(11);
    const NS = 440;
    const spag = [];
    {
      let x = helix[iFail].x, y = helix[iFail].y, vx = 0, vy = 0;
      for (let i = 0; i < NS; i++) {
        vx = vx * 0.9 + (rand() - 0.5) * 6;
        vy = vy * 0.9 + (rand() - 0.4) * 5;
        x += vx; y += vy;
        if (x < 80) { x = 80; vx = Math.abs(vx); }
        if (x > W - 80) { x = W - 80; vx = -Math.abs(vx); }
        if (y > base - 4) { y = base - 4; vy = -Math.abs(vy) * 0.6; }
        if (y < base - HV * 0.7) { y = base - HV * 0.7; vy = Math.abs(vy); }
        spag.push({ x, y });
      }
    }
    const targets = spag.map((_, i) => helix[Math.min(N, iFail + Math.round((i / (NS - 1)) * (N - iFail)))]);
    const T1 = 2600, T2 = T1 + 1900, T3 = T2 + 1800, T4 = T3 + 2000, T_END = T4 + 300;
    const pivot = { x: cx - R0, y: base };
    const iAir = Math.min(N, iFail + Math.floor((N - iFail) * 0.35));
    let ctx, ratio;
    function fit() { ({ ctx, ratio } = fitCanvas(canvas, W, H)); }
    fit();

    function bed() {
      ctx.fillStyle = '#2B3A39';
      rrect(ctx, cx - 210, base + 16, 420, 12, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(227,165,53,.35)';
      ctx.fillRect(cx - 210, base + 16, 420, 2);
    }
    function helixPath(i0, i1, front) {
      ctx.beginPath();
      let pen = false;
      for (let i = i0; i < i1; i++) {
        const p = helix[i], q = helix[i + 1];
        if (p.front !== front) { pen = false; continue; }
        if (!pen) { ctx.moveTo(p.x, p.y); pen = true; }
        ctx.lineTo(q.x, q.y);
      }
    }
    function drawHelix(i0, i1) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2E5654'; ctx.lineWidth = 1.6; helixPath(i0, i1, false); ctx.stroke();
      ctx.strokeStyle = '#DAD5C7'; ctx.lineWidth = 2.6; helixPath(i0, i1, true); ctx.stroke();
    }
    function hotTail(iHead, len) {
      for (let i = Math.max(0, iHead - len); i < iHead; i++) {
        const k = (iHead - i) / len;
        ctx.strokeStyle = k < 0.25 ? mix(C.hot, C.jaune, k / 0.25) : mix(C.jaune, C.orange, (k - 0.25) / 0.75);
        ctx.lineWidth = helix[i].front ? 2.8 : 1.8;
        ctx.beginPath(); ctx.moveTo(helix[i].x, helix[i].y); ctx.lineTo(helix[i + 1].x, helix[i + 1].y); ctx.stroke();
      }
    }
    function spaghetti(m, u, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (u === 0) { ctx.shadowColor = 'rgba(228,99,46,.6)'; ctx.shadowBlur = 6 * ratio; }
      ctx.beginPath();
      for (let i = 0; i < m; i++) {
        const a = spag[i], b = targets[i];
        const px = a.x + (b.x - a.x) * u, py = a.y + (b.y - a.y) * u;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    function tilted(angle, fn) {
      ctx.save();
      ctx.translate(pivot.x, pivot.y); ctx.rotate(angle); ctx.translate(-pivot.x, -pivot.y);
      fn();
      ctx.restore();
    }
    function label(text, color, y) {
      ctx.font = MONO; spacing(ctx, 2);
      ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, 28, y);
    }
    function frame(t) {
      ctx.clearRect(0, 0, W, H);
      bed();
      if (t < T1) {
        const iHead = Math.max(1, Math.floor((t / T1) * iFail));
        drawHelix(0, iHead);
        hotTail(iHead, 60);
        drawHotend(ctx, helix[iHead].x, helix[iHead].y - 2, 1);
        label('IMPRESSION · ESSAI 1', C.fog, 36);
      } else if (t < T2) {
        const u = (t - T1) / (T2 - T1);
        tilted(-0.16 * ease(Math.min(1, u * 1.6)), () => drawHelix(0, iFail));
        spaghetti(Math.max(2, Math.floor(u * NS)), 0, C.orange, 1);
        const p = helix[Math.min(N, iFail + Math.floor(u * (iAir - iFail)))];
        drawHotend(ctx, p.x, p.y - 2, 1);
        label('IMPRESSION · ESSAI 1', C.fog, 36);
      } else if (t < T3) {
        const u = (t - T2) / (T3 - T2);
        tilted(-0.16, () => drawHelix(0, iFail));
        spaghetti(NS, 0, C.orange, 1);
        drawHotend(ctx, helix[iAir].x, helix[iAir].y - 2, 0.35);
        const blink = 0.55 + 0.45 * Math.sin(t / 110);
        ctx.strokeStyle = 'rgba(228,99,46,' + blink.toFixed(3) + ')';
        ctx.lineWidth = 3;
        rrect(ctx, 10, 10, W - 20, H - 20, 14);
        ctx.stroke();
        label('IMPRESSION RATÉE DÉTECTÉE · PAUSE', C.orange, 36);
        if (u > 0.4) label('ANALYSE : PIÈCE DÉCOLLÉE DU PLATEAU', C.fog, 60);
      } else if (t < T4) {
        const u = ease((t - T3) / (T4 - T3));
        tilted(-0.16 * (1 - u), () => drawHelix(0, iFail));
        const fadeIn = smooth(0.6, 1, u);
        if (fadeIn > 0) { ctx.save(); ctx.globalAlpha = fadeIn; drawHelix(iFail, N); ctx.restore(); }
        spaghetti(NS, u, mix(C.orange, '#DAD5C7', u), 1 - smooth(0.75, 1, u));
        label('CORRECTION · ESSAI 2', C.jaune, 36);
      } else {
        drawHelix(0, N);
        label('DEUXIÈME ESSAI : RÉUSSI', C.tealGlow, 36);
      }
    }
    const anim = animator((t) => { if (t >= T_END) { frame(T_END); return false; } frame(t); return true; });
    const replay = document.getElementById('spaghetti-replay');
    if (replay) {
      replay.addEventListener('click', (e) => {
        if (reduceMotion.matches) frame(T_END); else anim.start();
        if (e.detail > 0) replay.blur();
      });
    }
    frame(T_END);
    return {
      enter() { fit(); if (reduceMotion.matches) { frame(T_END); return; } anim.start(); },
      leave() { anim.stop(); },
      resize() { fit(); if (!anim.running) frame(T_END); },
    };
  });

  /* ---- L’usine à porte-clés ---- */
  define('keys', (canvas) => {
    const W = Number(canvas.getAttribute('width'));
    const H = Number(canvas.getAttribute('height'));
    const FLOOR = H - 36, PX = W / 2, PW = 210, PH = 220;
    const COLW = 5, NC = Math.ceil(W / COLW);
    const SPAWN_END = 4800, DUST_AT = 5600, END = 7400, RATE = 0.055;
    const palette = [C.tealGlow, C.orange, C.jaune, C.paper, C.tealMid];
    let heights, flying, settled, count, rand, spawnClock, last;
    let ctx, ratio;
    function fit() { ({ ctx, ratio } = fitCanvas(canvas, W, H)); }
    fit();
    function reset() {
      rand = rng(3);
      heights = new Float32Array(NC);
      const c0 = Math.floor((PX - PW / 2) / COLW), c1 = Math.ceil((PX + PW / 2) / COLW);
      for (let c = c0; c < c1; c++) heights[c] = PH + 32;
      flying = []; settled = []; count = 0; spawnClock = 0; last = 0;
    }
    function spawn() {
      const dir = rand() < 0.5 ? -1 : 1;
      flying.push({
        x: PX + dir * 40, y: FLOOR - PH + 84,
        vx: dir * (90 + rand() * 300), vy: -(280 + rand() * 280),
        rot: rand() * 6.283, vr: (rand() - 0.5) * 14,
        color: palette[Math.floor(rand() * palette.length)],
      });
      count++;
    }
    function physics(dt) {
      let landed = false;
      for (const k of flying) {
        k.vy += 980 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.rot += k.vr * dt;
        if (k.x < 18) { k.x = 18; k.vx = Math.abs(k.vx) * 0.4; }
        if (k.x > W - 18) { k.x = W - 18; k.vx = -Math.abs(k.vx) * 0.4; }
        const c = clamp(Math.floor(k.x / COLW), 0, NC - 1);
        const ground = FLOOR - heights[c];
        if (k.vy > 0 && k.y >= ground - 6) {
          k.y = ground - 6; k.done = true; landed = true;
          settled.push(k);
          for (let d = -4; d <= 4; d++) {
            const cc = c + d;
            if (cc < 0 || cc >= NC) continue;
            heights[cc] = Math.max(heights[cc], FLOOR - k.y + 6 - Math.abs(d) * 1.6);
          }
        }
      }
      if (landed) flying = flying.filter((k) => !k.done);
    }
    function drawPrinter(dust, t) {
      const x0 = PX - PW / 2, y0 = FLOOR - PH;
      ctx.lineWidth = 2; ctx.strokeStyle = C.fog;
      ctx.fillStyle = mix(C.ink3, '#3B4746', dust * 0.7);
      rrect(ctx, x0, y0, PW, PH, 12); ctx.fill(); ctx.stroke();
      rrect(ctx, x0 + 14, y0 - 32, PW - 28, 28, 7); ctx.fill(); ctx.stroke();
      const spools = [C.teal, C.orange, C.jaune, C.paper];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = mix(spools[i], C.slate, dust * 0.8);
        ctx.beginPath(); ctx.arc(x0 + 44 + i * 40, y0 - 18, 8, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = 'rgba(18,118,118,' + (0.2 * (1 - dust * 0.6)).toFixed(3) + ')';
      ctx.strokeStyle = mix(C.teal, C.slate, dust);
      rrect(ctx, x0 + 16, y0 + 16, PW - 32, PH - 64, 8); ctx.fill(); ctx.stroke();
      const hx = x0 + PW / 2 + (dust > 0 ? 0 : Math.sin(t / 90) * 60);
      ctx.fillStyle = C.ink; ctx.fillRect(hx - 12, y0 + 30, 24, 16);
      ctx.fillStyle = mix(C.orange, C.slate, dust); ctx.fillRect(hx - 3, y0 + 46, 6, 6);
      ctx.fillStyle = mix(C.jaune, '#2B3A39', dust); ctx.fillRect(x0 + 18, y0 + PH - 34, 34, 18);
      if (dust > 0) {
        ctx.save();
        ctx.globalAlpha = dust;
        ctx.strokeStyle = 'rgba(242,239,230,.5)'; ctx.lineWidth = 1;
        const wx = x0 + PW - 6, wy = y0 + 6;
        for (let a = 0; a < 5; a++) {
          const ang = Math.PI / 2 + (a / 4) * (Math.PI / 2);
          ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(ang) * 70, wy + Math.sin(ang) * 70); ctx.stroke();
        }
        for (let r = 16; r <= 64; r += 16) {
          ctx.beginPath(); ctx.arc(wx, wy, r, Math.PI / 2, Math.PI); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(205,205,195,.55)';
        for (let i = 0; i < 44; i++) ctx.fillRect(x0 + 18 + ((i * 37) % (PW - 36)), y0 - 37 + (i % 3), 2, 2);
        ctx.restore();
      }
    }
    function drawKey(k, dust) {
      ctx.save();
      ctx.translate(k.x, k.y); ctx.rotate(k.rot);
      ctx.fillStyle = mix(k.color, C.slate, dust * 0.7);
      rrect(ctx, -13, -8, 28, 16, 4); ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(-7, 0, 2.6, 0, 6.283); ctx.fill();
      ctx.strokeStyle = mix(C.fog, '#6E7B7A', dust); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-17, 0, 5.5, 0, 6.283); ctx.stroke();
      ctx.restore();
    }
    function render(t) {
      ctx.clearRect(0, 0, W, H);
      const dust = clamp((t - DUST_AT) / 1200, 0, 1);
      ctx.fillStyle = 'rgba(157,177,175,.25)'; ctx.fillRect(0, FLOOR, W, 2);
      drawPrinter(dust, t);
      for (const k of settled) drawKey(k, dust);
      for (const k of flying) drawKey(k, dust);
      ctx.font = MONO; spacing(ctx, 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = dust > 0 ? C.fog : C.jaune;
      ctx.fillText('PORTE-CLÉS IMPRIMÉS : ' + count, 20, 30);
      if (dust > 0) {
        ctx.fillStyle = 'rgba(13,22,23,' + (0.38 * dust).toFixed(3) + ')';
        ctx.fillRect(0, 44, W, H - 44);
        ctx.save();
        ctx.globalAlpha = dust;
        ctx.font = "600 28px Oswald, 'Arial Narrow', sans-serif"; spacing(ctx, 5);
        ctx.textAlign = 'center'; ctx.fillStyle = C.paper;
        ctx.fillText('SIX MOIS PLUS TARD', W / 2, 104);
        ctx.restore();
      }
    }
    function simulate(until) {
      reset();
      const dt = 1 / 60;
      for (let t = 0; t < until; t += dt * 1000) {
        if (t < SPAWN_END) { spawnClock += dt; while (spawnClock > RATE) { spawnClock -= RATE; spawn(); } }
        physics(dt);
      }
    }
    const anim = animator((t) => {
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      if (t < SPAWN_END) { spawnClock += dt; while (spawnClock > RATE) { spawnClock -= RATE; spawn(); } }
      physics(dt);
      render(t);
      return t < END;
    });
    simulate(END);
    render(END);
    return {
      enter() {
        fit();
        if (reduceMotion.matches) { simulate(END); render(END); return; }
        reset();
        anim.start();
      },
      leave() { anim.stop(); },
      resize() { fit(); if (!anim.running) render(END); },
    };
  });

  /* ---- Le cadre explose ---- */
  define('explosion', (root) => {
    const box = root.querySelector('.verdict-box');
    const chips = Array.from(root.querySelectorAll('.chip'));
    const timers = [];
    const rand = rng(5);
    function clear() {
      while (timers.length) clearTimeout(timers.pop());
      root.querySelectorAll('.shard').forEach((s) => s.remove());
    }
    function center(el) {
      let x = 0, y = 0, n = el;
      while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2 };
    }
    function arm() {
      const cx = root.clientWidth / 2, cy = root.clientHeight * 0.44;
      chips.forEach((chip, i) => {
        const p = center(chip);
        chip.style.setProperty('--fx', (cx - p.x).toFixed(1) + 'px');
        chip.style.setProperty('--fy', (cy - p.y).toFixed(1) + 'px');
        chip.style.setProperty('--fr', ((rand() - 0.5) * 70).toFixed(1) + 'deg');
        chip.style.setProperty('--d', String(Math.round(rand() * 240 + (i % 6) * 45)));
      });
      root.classList.remove('is-burst');
      root.classList.add('is-boxed');
    }
    function burst() {
      const cx = root.clientWidth / 2, cy = root.clientHeight * 0.44;
      const bw = box.offsetWidth, bh = box.offsetHeight;
      for (let i = 0; i < 28; i++) {
        const s = document.createElement('span');
        s.className = 'shard';
        s.setAttribute('aria-hidden', 'true');
        const side = i % 4, u = rand();
        let x = cx - bw / 2 + u * bw, y = cy - bh / 2;
        if (side === 1) y = cy + bh / 2;
        else if (side === 2) { x = cx - bw / 2; y = cy - bh / 2 + u * bh; }
        else if (side === 3) { x = cx + bw / 2; y = cy - bh / 2 + u * bh; }
        const ang = Math.atan2(y - cy, x - cx) + (rand() - 0.5) * 0.6;
        const dist = 260 + rand() * 420;
        s.style.left = x.toFixed(1) + 'px';
        s.style.top = y.toFixed(1) + 'px';
        s.style.setProperty('--w', (20 + rand() * 50).toFixed(0) + 'px');
        s.style.setProperty('--sx', (Math.cos(ang) * dist).toFixed(0) + 'px');
        s.style.setProperty('--sy', (Math.sin(ang) * dist).toFixed(0) + 'px');
        s.style.setProperty('--r0', (rand() * 180).toFixed(0) + 'deg');
        s.style.setProperty('--r1', (rand() * 720 - 360).toFixed(0) + 'deg');
        s.style.setProperty('--sc', side % 2 ? 'var(--teal-glow)' : 'var(--orange)');
        root.appendChild(s);
      }
      root.classList.remove('is-boxed');
      root.classList.add('is-burst');
      timers.push(setTimeout(() => root.querySelectorAll('.shard').forEach((s) => s.remove()), 1300));
    }
    return {
      enter() {
        clear();
        if (reduceMotion.matches) { root.classList.remove('is-boxed', 'is-burst'); return; }
        arm();
        timers.push(setTimeout(burst, 1800));
      },
      leave() { clear(); },
    };
  });

  /* ---- Calculateur du prix de revient ---- */
  define('calc', (form) => {
    const mass = document.getElementById('calc-mass');
    const minutes = document.getElementById('calc-hours');
    const price = document.getElementById('calc-price');
    const kwh = document.getElementById('calc-kwh');
    const outMass = document.getElementById('calc-mass-out');
    const outMinutes = document.getElementById('calc-hours-out');
    const outPrice = document.getElementById('calc-price-out');
    const outKwh = document.getElementById('calc-kwh-out');
    const outTotal = document.getElementById('calc-total');
    const outFil = document.getElementById('calc-fil');
    const outElec = document.getElementById('calc-elec');
    const barFil = document.getElementById('calc-bar-fil');
    const barElec = document.getElementById('calc-bar-elec');
    const presets = Array.from(form.querySelectorAll('.preset'));
    const eur = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dec = new Intl.NumberFormat('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function duration(min) {
      const h = Math.floor(min / 60), m = min % 60;
      return h ? h + ' h ' + String(m).padStart(2, '0') : m + ' min';
    }
    function update() {
      const g = Number(mass.value), min = Number(minutes.value), p = Number(price.value), e = Number(kwh.value);
      const fil = (g * p) / 1000;
      const elec = (0.2 * (min / 60) + 0.075) * e;
      outMass.textContent = g + ' g';
      outMinutes.textContent = duration(min);
      outPrice.textContent = dec.format(p) + ' €/kg';
      outKwh.textContent = dec.format(e) + ' €/kWh';
      outFil.textContent = eur.format(fil);
      outElec.textContent = eur.format(elec);
      outTotal.textContent = eur.format(fil + elec);
      barFil.style.flexGrow = String(Math.max(fil, 0.0001));
      barElec.style.flexGrow = String(Math.max(elec, 0.0001));
    }
    presets.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        presets.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        mass.value = btn.dataset.mass;
        minutes.value = btn.dataset.min;
        update();
        if (e.detail > 0) btn.blur();
      });
    });
    [mass, minutes].forEach((el) => el.addEventListener('input', () => {
      presets.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      update();
    }));
    [price, kwh].forEach((el) => el.addEventListener('input', update));
    form.addEventListener('submit', (e) => e.preventDefault());
    update();
    return {};
  });

  window.Scenes = {
    mountAll,
    resize,
    enter: (slide, opts) => call(slide, 'enter', opts),
    leave: (slide) => call(slide, 'leave'),
    build: (slide, step) => call(slide, 'build', step),
  };
})();
